"use client";

import { useEffect, useRef, useState } from "react";
import { Escaparate } from "../components/Escaparate.tsx";
import { BudgetBasket } from "../components/BudgetBasket.tsx";
import { historicalPrices } from "../lib/budget-planner.ts";
import { readPublicCatalog } from "../lib/public-catalog.ts";
import { fixture } from "../lib/storefront.ts";
import { hoyEnGuatemala } from "./catalogo/validacion.ts";
import styles from "./BudgetHome.module.css";

type Catalog = { status: "loading" } | { status: "error"; message: string }
  | { status: "ready"; prices: ReturnType<typeof historicalPrices> };

export function PagesHome() {
  const [demo, setDemo] = useState(false);
  const homeHeading = useRef<HTMLHeadingElement>(null);
  const demoView = useRef<HTMLDivElement>(null);
  const changedView = useRef(false);
  function showDemo(open: boolean) {
    changedView.current = true;
    setDemo(open);
  }
  useEffect(() => {
    if (!changedView.current) return;
    const heading = demo ? demoView.current?.querySelector("h1, h2") : homeHeading.current;
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [demo]);
  const [catalog, setCatalog] = useState<Catalog>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const result = await readPublicCatalog(hoyEnGuatemala(), fetch, controller.signal);
      if (controller.signal.aborted) return;
      if (result.status === "ready") {
        try {
          setCatalog({ status: "ready", prices: historicalPrices(result) });
        } catch {
          setCatalog({ status: "error", message: "Las variantes publicadas son ambiguas." });
        }
      } else setCatalog(result);
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  return <>
    <div hidden={demo}>
      <main className={styles.home}>
        <header className={styles.intro}>
          <h1 ref={homeHeading}>Arma tu canasta <span>sin salirte del presupuesto</span></h1>
          <p>Ingresa cuánto puedes gastar, elige tus productos y suma el traslado antes de salir</p>
          <button onClick={() => showDemo(true)}>Probar demo</button>
        </header>
        {catalog.status === "loading" && <p role="status">Consultando precios observados…</p>}
        {catalog.status === "error" && <div role="status">{catalog.message}{" "}
          <button onClick={() => { setCatalog({ status: "loading" }); setAttempt(n => n + 1); }}>Reintentar</button></div>}
        {catalog.status === "ready" && (catalog.prices.length
          ? <BudgetBasket prices={catalog.prices} />
          : <p role="status">No hay precios históricos publicados para armar una canasta.</p>)}
      </main>
    </div>
    {demo && <div ref={demoView}>
      <div className={styles.secondary}><button onClick={() => showDemo(false)}>Volver a mi canasta</button></div>
      <Escaparate state={fixture} />
    </div>}
  </>;
}
