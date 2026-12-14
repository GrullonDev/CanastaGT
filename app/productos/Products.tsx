"use client";

import { useEffect, useState } from "react";
import { hoyEnGuatemala } from "../catalogo/validacion.ts";
import { fechaCorta, formatoQ } from "../../components/formato.ts";
import { readPublicCatalog } from "../../lib/public-catalog.ts";
import type { ReferencePrice } from "../../lib/storefront.ts";
import { referenceFor } from "./references.ts";
import variants from "./variantes.json";
import styles from "./productos.module.css";

export function Products({ readPrices }: { readPrices: boolean }) {
  const [references, setReferences] = useState<ReferencePrice[]>([]);
  const [status, setStatus] = useState(readPrices ? "loading" : "empty");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!readPrices) return;
    const controller = new AbortController();
    readPublicCatalog(hoyEnGuatemala(), fetch, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const prices = result.status === "ready" ? result.references ?? [] : [];
      setReferences(prices);
      setStatus(result.status === "error" ? "error" : prices.length ? "ready" : "empty");
    });
    return () => controller.abort();
  }, [readPrices, attempt]);

  return (
    <>
      <div role="status" className={styles.status}>
        {status === "loading" && "Consultando precios observados…"}
        {status === "empty" && "No hay precios publicados para estas variantes."}
        {status === "ready" && "Precios históricos de referencia. No son ofertas vigentes ni garantizan existencias."}
        {status === "error" && (
          <>
            No se pudieron consultar los precios. Puedes seguir viendo el catálogo.{" "}
            <button type="button" onClick={() => {
              setStatus("loading");
              setAttempt(n => n + 1);
            }}>Reintentar</button>
          </>
        )}
      </div>
      <section className={styles.grid} aria-label="Productos y variantes">
        {variants.map(({ name, presentation, stores }) => (
          <article key={name + presentation}>
            <h2>{name}</h2>
            <p>{presentation}</p>
            <ul>
              {stores.map(store => {
                const price = referenceFor(references, name, presentation, store);
                return (
                  <li key={store}>
                    <strong>{store}</strong>
                    {price ? (
                      <div className={styles.observed}>
                        Precio observado · <strong>{formatoQ(price.price)}</strong>
                        <br />
                        <time dateTime={price.from}>{fechaCorta(price.from)}</time> · {price.branch}
                        <br />
                        <a href={price.source} rel="noreferrer">Ver fuente en {store}</a>
                      </div>
                    ) : <span>Precio por confirmar</span>}
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </section>
    </>
  );
}
