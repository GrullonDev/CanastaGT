"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import type { Item, Observation, Plan } from "../lib/contract.ts";
import { compare } from "../lib/engine.ts";
import type { ReferencePrice, StorefrontState } from "../lib/storefront.ts";
import { Aviso, Pie } from "./Aviso.tsx";
import { Icono } from "./Icono.tsx";
import {
  MAX_PAQUETES,
  fechaCorta,
  formatoPorcentaje,
  formatoQ,
  leerPaquetes,
  leerTraslado,
  plural,
  presentacion,
} from "./formato.ts";
import { observacionUsada } from "./hechos.ts";
import styles from "./Escaparate.module.css";

function Monto({ texto }: { texto: string }) {
  if (texto.length <= "Q999,999.99".length) {
    return <span className={styles.montoFijo}>{texto}</span>;
  }
  const partes = texto.split(",");
  return (
    <span className={styles.montoQ}>
      {partes.map((parte, i) => (
        <Fragment key={i}>
          {i < partes.length - 1 ? `${parte},` : parte}
          {i < partes.length - 1 && <wbr />}
        </Fragment>
      ))}
    </span>
  );
}

function conMontos(texto: string): ReactNode[] {
  return texto.split(/(-?Q[\d,]+\.\d{2})/).map((trozo, i) =>
    i % 2 === 1 ? <Monto key={i} texto={trozo} /> : trozo,
  );
}

type TiendaResumen = {
  store: string;
  total: number | null;
  fechas: string[];
  faltantes: string[];
};

function resumirTienda(
  store: string,
  items: Item[],
  rows: Observation[],
  date: string,
): TiendaResumen {
  let total = 0;
  const fechas = new Set<string>();
  const faltantes: string[] = [];

  for (const item of items) {
    const obs = observacionUsada(rows, store, item, date);
    if (!obs || !obs.available || obs.condition || obs.until < date) {
      faltantes.push(`${item.id} (${presentacion(item.size, item.unit)})`);
      continue;
    }
    const paquetes = Math.ceil(item.quantity / obs.size);
    total += paquetes * obs.price;
    fechas.add(obs.from);
  }

  return {
    store,
    total: faltantes.length === 0 ? total : null,
    fechas: [...fechas].sort(),
    faltantes,
  };
}

function DetalleOpcion({
  titulo,
  plan,
  recomendada,
  sinPlan,
  rows,
  date,
}: {
  titulo: string;
  plan: Plan | null;
  recomendada: boolean;
  sinPlan: string;
  rows: Observation[];
  date: string;
}) {
  const [abierta, setAbierta] = useState(false);

  return (
    <article className={`${styles.opcion}${recomendada ? ` ${styles.recomendada}` : ""}`}>
      <header className={styles.opcionCabeza}>
        <h3>
          <Icono nombre={titulo === "Dos tiendas" ? "store" : "storefront"} />
          {titulo}
        </h3>
        {recomendada && (
          <span className={styles.insignia}>
            <Icono nombre="check_circle" />
            Recomendada
          </span>
        )}
      </header>
      {plan === null ? (
        <p>{sinPlan}</p>
      ) : (
        <>
          <div className={styles.linea}>
            <span>Total</span>
            <strong className={styles.tiendaTotal}>
              <Monto texto={formatoQ(plan.total)} />
            </strong>
          </div>
          <p className={styles.tiendaMeta}>
            {plan.travel > 0
              ? `Incluye ${formatoQ(plan.travel)} de traslado adicional.`
              : "Sin traslado adicional."}
          </p>
          <div className={styles.desglose}>
            <button
              type="button"
              className={styles.botonDetalle}
              aria-expanded={abierta}
              onClick={() => setAbierta(v => !v)}
            >
              Detalle por tienda
              <Icono nombre="expand_more" />
            </button>
            {abierta && (
              <ul className={styles.listaDetalle}>
                {plan.purchases.map(p => {
                  const obs = observacionUsada(rows, p.store, p, date);
                  return (
                    <li key={`${p.store}-${p.id}-${p.size}-${p.unit}`}>
                      <div className={styles.linea}>
                        <span>
                          {p.store} · {p.id} ({presentacion(p.size, p.unit)} × {p.packages})
                        </span>
                        <strong>
                          <Monto texto={formatoQ(p.subtotal)} />
                        </strong>
                      </div>
                      {obs && (
                        <span className={styles.vigencia}>
                          Observado el {fechaCorta(obs.from)}
                        </span>
                      )}
                    </li>
                  );
                })}
                <li className={styles.totales}>
                  <div className={styles.linea}>
                    <span>Subtotal productos</span>
                    <span>
                      <Monto texto={formatoQ(plan.subtotal)} />
                    </span>
                  </div>
                  <div className={styles.linea}>
                    <span>Traslado</span>
                    <span>
                      <Monto texto={formatoQ(plan.travel)} />
                    </span>
                  </div>
                  <div className={styles.linea}>
                    <strong>Total</strong>
                    <strong>
                      <Monto texto={formatoQ(plan.total)} />
                    </strong>
                  </div>
                </li>
              </ul>
            )}
          </div>
        </>
      )}
    </article>
  );
}

function Referencias({ prices }: { prices: ReferencePrice[] }) {
  return (
    <section className={styles.referencias} aria-labelledby="titulo-referencias">
      <h2 id="titulo-referencias">Precios históricos de referencia</h2>
      <p>Precios normales observados en la fecha indicada. No confirman existencias ni ofertas vigentes.
        Estos precios no se usan para recomendar una canasta.</p>
      <div className={styles.tiendasGrid}>
        {prices.map(item => (
          <article className={styles.tiendaCard} key={JSON.stringify([item.source, item.branch, item.from])}>
            <div className={styles.tiendaCabeza}>
              <h3>{item.name} · {item.brand} · {presentacion(item.size, item.unit)}</h3>
              <strong className={styles.tiendaTotal}><Monto texto={formatoQ(item.price)} /></strong>
            </div>
            <p className={styles.ayuda}>{item.store} · {item.branch}</p>
            <p className={styles.tiendaMeta}>
              Observado el <time dateTime={item.from}>{fechaCorta(item.from)}</time>
              {" · "}<a href={item.source} rel="noreferrer">Ver fuente en {item.store}</a>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Escaparate({ state, published = false, onRetry }: {
  state: StorefrontState;
  published?: boolean;
  onRetry?: () => void;
}) {
  if (state.status === "loading") {
    return (
      <div className={styles.raiz}>
        <main className={styles.pagina}>
          <header className={styles.encabezado}>
            <p className={styles.marca}>
              <Icono nombre="shopping_basket" />
              CanastaGT
            </p>
            <h1 className={styles.titulo}>¿Una tienda o dos?</h1>
          </header>
          <section className={`${styles.resumen} ${styles.neutro} ${styles.estadoSolo}`} role="status" aria-busy="true">
            <span className={styles.insignia}>
              <Icono nombre="info" />
              Cargando
            </span>
            <h2 className={styles.resumenTitulo}>{published ? "Cargando precios…" : "Cargando precios de prueba…"}</h2>
            <p>Estamos preparando la comparación entre supermercados.</p>
          </section>
          <div className={styles.pie}>
            {!published && <Pie />}
          </div>
        </main>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className={styles.raiz}>
        <main className={styles.pagina}>
          <header className={styles.encabezado}>
            <p className={styles.marca}>
              <Icono nombre="shopping_basket" />
              CanastaGT
            </p>
            <h1 className={styles.titulo}>¿Una tienda o dos?</h1>
          </header>
          <section className={`${styles.resumen} ${styles.fallo} ${styles.estadoSolo}`} role="alert">
            <span className={styles.insignia}>
              <Icono nombre="error" />
              Sin datos
            </span>
            <h2 className={styles.resumenTitulo}>No se pudo cargar el catálogo.</h2>
            <p>{state.message}</p>
            {onRetry && <button type="button" onClick={onRetry}>Reintentar</button>}
          </section>
          <div className={styles.pie}>
            {!published && <Pie />}
          </div>
        </main>
      </div>
    );
  }

  if (published && state.references?.length && state.rows.length === 0) {
    return (
      <div className={styles.raiz}>
        <main className={styles.pagina}>
          <header className={styles.encabezado}>
            <h1 className={styles.titulo}>CanastaGT</h1>
          </header>
          <Referencias prices={state.references} />
        </main>
      </div>
    );
  }

  if (state.products.length === 0 || (published && state.rows.length === 0)) {
    return (
      <div className={styles.raiz}>
        <main className={styles.pagina}>
          <header className={styles.encabezado}>
            <p className={styles.marca}>
              <Icono nombre="shopping_basket" />
              CanastaGT
            </p>
            <time className={styles.fecha} dateTime={state.date}>
              {fechaCorta(state.date)}
            </time>
            <h1 className={styles.titulo}>¿Una tienda o dos?</h1>
          </header>
          <section className={`${styles.resumen} ${styles.neutro} ${styles.estadoSolo}`} role="status">
            <span className={styles.insignia}>
              <Icono nombre="info" />
              Catálogo vacío
            </span>
            <h2 className={styles.resumenTitulo}>No hay productos para comparar.</h2>
            <p>{published ? "No hay precios vigentes y confirmados." : "Cuando se carguen productos ficticios de prueba podrás armar tu canasta."}</p>
          </section>
          <div className={styles.pie}>
            {!published && <Pie />}
          </div>
        </main>
      </div>
    );
  }

  return <EscaparateListo state={state} published={published} />;
}

function EscaparateListo({
  state, published,
}: {
  published: boolean;
  state: Extract<StorefrontState, { status: "ready" }>;
}) {
  const [paquetes, setPaquetes] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      state.products.map(p => [`${p.id}|${p.size}|${p.unit}`, "1"]),
    ),
  );
  const [traslado, setTraslado] = useState("20.00");

  const lecturaTraslado = leerTraslado(traslado);
  const lecturas = useMemo(
    () =>
      state.products.map(p => {
        const clave = `${p.id}|${p.size}|${p.unit}`;
        return { p, clave, lectura: leerPaquetes(paquetes[clave] ?? "0") };
      }),
    [state.products, paquetes],
  );

  const items = useMemo<Item[]>(() => {
    if (lecturas.some(l => !l.lectura.ok)) return [];
    return lecturas.flatMap(({ p, lectura }) =>
      lectura.ok && lectura.paquetes > 0
        ? [{ id: p.id, size: p.size, unit: p.unit, quantity: lectura.paquetes * p.size }]
        : [],
    );
  }, [lecturas]);

  const hayInvalido = lecturas.some(l => !l.lectura.ok) || !lecturaTraslado.ok;

  const comparacion = useMemo(() => {
    if (hayInvalido || items.length === 0 || !lecturaTraslado.ok) return null;
    return compare(items, state.rows, state.date, lecturaTraslado.centavos);
  }, [hayInvalido, items, state.rows, state.date, lecturaTraslado]);

  const resumenTiendas = useMemo(
    () =>
      items.length === 0 || hayInvalido
        ? []
        : state.stores.map(s => resumirTienda(s, items, state.rows, state.date)),
    [items, hayInvalido, state.stores, state.rows, state.date],
  );

  function renderRecomendacion() {
    if (hayInvalido) {
      return (
        <section className={`${styles.resumen} ${styles.fallo}`} role="status">
          <span className={styles.insignia}>
            <Icono nombre="error" />
            Revisa los datos
          </span>
          <h2 className={styles.resumenTitulo}>Corrige las cantidades o el traslado.</h2>
          <p>Usa números enteros de 0 a {MAX_PAQUETES} en paquetes y quetzales válidos.</p>
        </section>
      );
    }

    if (items.length === 0) {
      return (
        <section className={`${styles.resumen} ${styles.neutro}`} role="status">
          <span className={styles.insignia}>
            <Icono nombre="info" />
            Canasta vacía
          </span>
          <h2 className={styles.resumenTitulo}>Elige al menos un producto.</h2>
          <p>Suma paquetes en tu canasta para comparar las tiendas.</p>
        </section>
      );
    }

    if (!comparacion || comparacion.best === null) {
      return (
        <section className={`${styles.resumen} ${styles.neutro}`} role="status">
          <span className={styles.insignia}>
            <Icono nombre="info" />
            Canasta incompleta
          </span>
          <h2 className={styles.resumenTitulo}>La canasta no está completa.</h2>
          <p>
            Ninguna tienda o combinación de dos tiendas cubre todos los artículos con precio vigente.
          </p>
        </section>
      );
    }

    if (comparacion.single === null && comparacion.split) {
      return (
        <section className={`${styles.resumen} ${styles.neutro}`} role="status">
          <span className={styles.insignia}>
            <Icono nombre="info" />
            Sin referencia de una tienda
          </span>
          <h2 className={styles.resumenTitulo}>
            {conMontos(`Total en dos tiendas: ${formatoQ(comparacion.split.total)}`)}
          </h2>
          <p>
            {conMontos(
              `Solo dividiendo la compra cubres toda la canasta, con ${formatoQ(comparacion.split.travel)} de traslado incluido.`,
            )}
          </p>
        </section>
      );
    }

    if (comparacion.single && comparacion.split === null) {
      return (
        <section className={`${styles.resumen} ${styles.bien}`} role="status">
          <span className={styles.insignia}>
            <Icono nombre="check_circle" />
            Recomendada: Una tienda
          </span>
          <h2 className={styles.resumenTitulo}>
            {conMontos(`Total: ${formatoQ(comparacion.single.total)}`)}
          </h2>
          <p>Solo una tienda cubre toda tu canasta sin traslado adicional.</p>
        </section>
      );
    }

    const neto = comparacion.netSavings ?? 0;
    const viaje = formatoQ(comparacion.split?.travel ?? 0);

    if (neto > 0) {
      const pct =
        comparacion.savingsPercent !== null
          ? ` Es ${formatoPorcentaje(comparacion.savingsPercent)} menos que en una tienda.`
          : "";
      return (
        <section className={`${styles.resumen} ${styles.bien}`} role="status">
          <span className={styles.insignia}>
            <Icono nombre="check_circle" />
            Recomendada: Dos tiendas
          </span>
          <h2 className={styles.resumenTitulo}>
            {conMontos(`Ahorras ${formatoQ(neto)}`)}
          </h2>
          <p>{conMontos(`Comprando en dos tiendas con ${viaje} de traslado.${pct}`)}</p>
        </section>
      );
    }

    if (neto === 0) {
      return (
        <section className={`${styles.resumen} ${styles.bien}`} role="status">
          <span className={styles.insignia}>
            <Icono nombre="check_circle" />
            Empate · Conviene una tienda
          </span>
          <h2 className={styles.resumenTitulo}>
            {conMontos(`Empate en ${formatoQ(comparacion.single?.total ?? 0)}`)}
          </h2>
          <p>
            {conMontos(
              `Con ${viaje} de traslado pagas lo mismo. Conviene comprar todo en una tienda.`,
            )}
          </p>
        </section>
      );
    }

    return (
      <section className={`${styles.resumen} ${styles.bien}`} role="status">
        <span className={styles.insignia}>
          <Icono nombre="check_circle" />
          Recomendada: Una tienda
        </span>
        <h2 className={styles.resumenTitulo}>
          {conMontos(`Ahorras ${formatoQ(-neto)} en una tienda`)}
        </h2>
        <p>{conMontos(`Dividir la compra sale ${formatoQ(-neto)} más caro con ${viaje} de traslado.`)}</p>
      </section>
    );
  }

  return (
    <div className={styles.raiz}>
      <main className={styles.pagina}>
        <header className={styles.encabezado}>
          <p className={styles.marca}>
            <Icono nombre="shopping_basket" />
            CanastaGT
          </p>
          <span className={styles.avisoEscritorio}>
            {published ? "Precios observados" : <Aviso />}
          </span>
          <time className={styles.fecha} dateTime={state.date}>
            {fechaCorta(state.date)}
          </time>
          <h1 className={styles.titulo}>¿Una tienda o dos?</h1>
        </header>

        <div className={styles.entradas}>
          <fieldset className={styles.panel}>
            <legend className={styles.etiquetaCampo}>{published ? "Tu canasta" : "Tu canasta (datos ficticios)"}</legend>
            <p className={styles.ayuda}>Ajusta los paquetes que necesitas.</p>
            <ul className={styles.productos}>
              {lecturas.map(({ p, clave, lectura }, i) => {
                const n = lectura.ok ? lectura.paquetes : null;
                const idError = `error-paquetes-${i}`;
                return (
                  <li key={clave} className={styles.producto}>
                    <div className={styles.productoNombre}>
                      <span className={styles.productoTitulo}>
                        {p.name} · {presentacion(p.size, p.unit)}
                      </span>
                      <span className={styles.productoDetalle}>{p.brand}</span>
                    </div>
                    <div className={styles.cantidad}>
                      <button
                        type="button"
                        className={styles.botonCantidad}
                        aria-label={`Quitar un paquete de ${p.name} ${presentacion(p.size, p.unit)}`}
                        disabled={n === null || n <= 0}
                        onClick={() =>
                          n !== null &&
                          setPaquetes(prev => ({
                            ...prev,
                            [clave]: String(Math.max(0, n - 1)),
                          }))
                        }
                      >
                        <Icono nombre="remove" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        className={styles.campoCantidad}
                        aria-label={`Paquetes de ${p.name} ${presentacion(p.size, p.unit)}`}
                        value={paquetes[clave] ?? "0"}
                        onChange={e =>
                          setPaquetes(prev => ({ ...prev, [clave]: e.target.value }))
                        }
                        aria-invalid={lectura.ok ? undefined : true}
                        aria-describedby={lectura.ok ? undefined : idError}
                      />
                      <button
                        type="button"
                        className={`${styles.botonCantidad} ${styles.botonCantidadMas}`}
                        aria-label={`Agregar un paquete de ${p.name} ${presentacion(p.size, p.unit)}`}
                        disabled={n === null || n >= MAX_PAQUETES}
                        onClick={() =>
                          n !== null &&
                          setPaquetes(prev => ({
                            ...prev,
                            [clave]: String(Math.min(MAX_PAQUETES, n + 1)),
                          }))
                        }
                      >
                        <Icono nombre="add" />
                      </button>
                    </div>
                    {!lectura.ok && (
                      <p id={idError} className={`${styles.errorCampo} ${styles.errorProducto}`}>
                        <Icono nombre="error" />
                        {lectura.mensaje}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <div className={styles.panel}>
            <label className={styles.etiquetaCampo} htmlFor="traslado-cuatro">
              <Icono nombre="directions_bus" />
              Traslado adicional (GTQ)
            </label>
            <div className={styles.campoMoneda}>
              <span className={styles.prefijo} aria-hidden="true">
                Q
              </span>
              <input
                id="traslado-cuatro"
                type="text"
                inputMode="decimal"
                className={styles.campoTexto}
                value={traslado}
                onChange={e => setTraslado(e.target.value)}
                aria-invalid={lecturaTraslado.ok ? undefined : true}
                aria-describedby={lecturaTraslado.ok ? "ayuda-traslado-4" : "ayuda-traslado-4 error-traslado-4"}
              />
            </div>
            <p id="ayuda-traslado-4" className={styles.ayuda}>
              Lo que te cuesta ir a una segunda tienda.
            </p>
            {!lecturaTraslado.ok && (
              <p id="error-traslado-4" className={styles.errorCampo}>
                <Icono nombre="error" />
                {lecturaTraslado.mensaje}
              </p>
            )}
          </div>
        </div>

        <div className={styles.resultado}>
          {renderRecomendacion()}

          {resumenTiendas.length > 0 && (
            <section className={styles.panel} aria-label="Totales por supermercado">
              <h2>Totales completos por tienda</h2>
              <p className={styles.ayuda}>
                Solo mostramos total cuando la tienda tiene {plural(items.length, "producto", "productos")}.
              </p>
              <div className={styles.tiendasGrid} style={{ marginTop: 12 }}>
                {resumenTiendas.map(t => (
                  <article key={t.store} className={styles.tiendaCard}>
                    <div className={styles.tiendaCabeza}>
                      <h3>{t.store}</h3>
                      {t.total !== null ? (
                        <strong className={styles.tiendaTotal}>
                          <Monto texto={formatoQ(t.total)} />
                        </strong>
                      ) : (
                        <span className={styles.tiendaIncompleta}>Incompleta</span>
                      )}
                    </div>
                    <p className={styles.tiendaMeta}>
                      {t.total !== null
                        ? `Observado el ${t.fechas.map(fechaCorta).join(", ")}`
                        : `Falta: ${t.faltantes.join(", ")}`}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}

          {comparacion && (
            <div className={styles.opciones}>
              <DetalleOpcion
                titulo="Una tienda"
                plan={comparacion.single}
                recomendada={comparacion.best === "single"}
                sinPlan="Ninguna tienda cubre toda tu canasta."
                rows={state.rows}
                date={state.date}
              />
              <DetalleOpcion
                titulo="Dos tiendas"
                plan={comparacion.split}
                recomendada={comparacion.best === "split"}
                sinPlan="No hay combinación de dos tiendas que cubra toda tu canasta."
                rows={state.rows}
                date={state.date}
              />
            </div>
          )}
        </div>

        {published && !!state.references?.length && <Referencias prices={state.references} />}
        <div className={styles.pie}>
          {!published && <Pie />}
        </div>
      </main>
    </div>
  );
}
