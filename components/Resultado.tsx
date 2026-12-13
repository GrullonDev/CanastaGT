import { Fragment, useState, type ReactNode } from "react";
import type { Comparison, Observation, Plan, Purchase } from "../lib/contract.ts";
import { Icono } from "./Icono.tsx";
import type { Estado } from "./tipos.ts";
import { etiquetaDesdeId, fechaCorta, formatoPorcentaje, formatoQ, presentacion } from "./formato.ts";
import { faltantesPorTienda, observacionUsada } from "./hechos.ts";

// Montos hasta Q999,999.99: un solo texto sin corte (nowrap), así el árbol de
// accesibilidad lo entrega entero. Montos mayores: posible corte solo tras un
// separador de miles con <wbr>; ahí el árbol puede entregarlos en partes
// ("Q1,027," y "225.00"), un límite aceptado porque son montos irreales aquí.
function Monto({ texto }: { texto: string }) {
  if (texto.length <= "Q999,999.99".length) return <span className="monto-fijo">{texto}</span>;
  const partes = texto.split(",");
  // inline-block: el monto pasa entero a la línea siguiente si no cabe y solo
  // se corta en <wbr> cuando ni solo en una línea cabe.
  return (
    <span className="monto-q">
      {partes.map((parte, i) => (
        <Fragment key={i}>
          {i < partes.length - 1 ? `${parte},` : parte}
          {i < partes.length - 1 && <wbr />}
        </Fragment>
      ))}
    </span>
  );
}

// Envuelve cada monto de una frase para que no se parta en medio.
function conMontos(texto: string): ReactNode[] {
  return texto.split(/(-?Q[\d,]+\.\d{2})/).map((trozo, i) =>
    i % 2 === 1 ? <Monto key={i} texto={trozo} /> : trozo,
  );
}

type Resumen = { insignia?: string; titulo: string; detalle: string };

function resumir(c: Comparison, nProductos: number): Resumen {
  if (c.best === null) {
    return {
      titulo: "La canasta no está completa.",
      detalle:
        "Ninguna tienda, sola o dividiendo en dos, tiene todos los productos con precio vigente. No mostramos totales parciales: harían parecer más barata una compra incompleta.",
    };
  }
  if (c.single === null && c.split) {
    return {
      insignia: "Única opción: Dos tiendas",
      titulo: `Total: ${formatoQ(c.split.total)}`,
      detalle: `Solo al dividir la compra cubres toda la canasta, con ${formatoQ(c.split.travel)} de traslado incluido. No hay opción de una sola tienda para comparar.`,
    };
  }
  if (c.single && c.split === null) {
    return {
      titulo: `Total: ${formatoQ(c.single.total)}`,
      detalle:
        nProductos === 1
          ? "Con un solo producto no hay nada que dividir entre dos tiendas."
          : "No hay una combinación de dos tiendas que cubra toda la canasta.",
    };
  }
  if (!c.split || !c.single || c.netSavings === null) {
    return { titulo: "No se pudo hacer la comparación.", detalle: "Revisa la canasta." };
  }
  const viaje = formatoQ(c.split.travel);
  const neto = c.netSavings;
  if (neto > 0) {
    const porcentaje = c.savingsPercent === null ? "" : ` Es ${formatoPorcentaje(c.savingsPercent)} menos que en una tienda.`;
    return {
      titulo: `Ahorras ${formatoQ(neto)}`,
      detalle: `Comprando en dos tiendas, con ${viaje} de traslado incluido.${porcentaje}`,
    };
  }
  if (neto === 0) {
    return {
      titulo: `Empate en ${formatoQ(c.single.total)}`,
      detalle: `Con ${viaje} de traslado pagas lo mismo. Conviene comprar todo en una tienda.`,
    };
  }
  return {
    titulo: `Ahorras ${formatoQ(-neto)} en una tienda`,
    detalle: `Dividir la compra sale ${formatoQ(-neto)} más caro con ${viaje} de traslado incluido.`,
  };
}

function porTienda(purchases: Purchase[]): [string, Purchase[]][] {
  const mapa = new Map<string, Purchase[]>();
  for (const p of purchases) mapa.set(p.store, [...(mapa.get(p.store) ?? []), p]);
  return [...mapa.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function Vigencia({ rows, compra, date }: { rows: Observation[]; compra: Purchase; date: string }) {
  const o = observacionUsada(rows, compra.store, compra, date);
  if (!o) return null;
  return (
    <span className="vigencia">
      Observado el {fechaCorta(o.from)} · vigente hasta el {fechaCorta(o.until)}
      {o.until === date ? " (vence el día de la comparación y aún vale)" : ""}
    </span>
  );
}

function Opcion({
  plan, doble = false, recomendada, abierta, alternar, rows, date, sinPlan,
}: {
  plan: Plan | null; doble?: boolean; recomendada: boolean; abierta: boolean;
  alternar: () => void; rows: Observation[]; date: string; sinPlan?: string;
}) {
  const titulo = doble ? "Dos tiendas" : "Una tienda";
  const id = doble ? "detalle-dos" : "detalle-una";
  return (
    <article className={`opcion${recomendada ? " recomendada" : ""}`}>
      <header className="opcion-cabeza">
        <h3><Icono nombre={doble ? "store" : "storefront"} />{titulo}</h3>
        {recomendada && <span className="insignia"><Icono nombre="check_circle" />Recomendada</span>}
      </header>
      {plan === null ? (
        <p>{sinPlan}</p>
      ) : (
        <>
          <div className="importe">
            <strong><Monto texto={formatoQ(plan.total)} /></strong>
            <span className="movil">
              {doble ? conMontos(`Con ${formatoQ(plan.travel)} de traslado`) : "Sin traslado"}
            </span>
            <span className="amplio">
              {doble ? conMontos(`Incluye ${formatoQ(plan.travel)} de traslado adicional.`)
                : `Todo en ${etiquetaDesdeId(plan.purchases[0].store)}, sin traslado adicional.`}
            </span>
          </div>
          <div className="desglose">
            <button type="button" aria-expanded={abierta} aria-controls={id}
              aria-label={`Detalle por tienda, ${titulo}`} onClick={alternar}>
              Detalle por tienda <Icono nombre="expand_more" />
            </button>
          </div>
          <div id={id} hidden={!abierta}>
            {porTienda(plan.purchases).map(([tienda, compras]) => (
              <section key={tienda} className="tienda" aria-label={etiquetaDesdeId(tienda)}>
                <h4>{etiquetaDesdeId(tienda)}</h4>
                <ul>
                  {compras.map(c => (
                    <li key={`${c.id}|${c.size}|${c.unit}`}>
                      <span className="linea">
                        <span>
                          {etiquetaDesdeId(c.id)} · {presentacion(c.size, c.unit)} × {c.packages}
                        </span>
                        <span className="monto"><Monto texto={formatoQ(c.subtotal)} /></span>
                      </span>
                      <Vigencia rows={rows} compra={c} date={date} />
                    </li>
                  ))}
                </ul>
                <p className="linea subtotal-tienda">
                  <span>Subtotal en {etiquetaDesdeId(tienda)}</span>
                  <span className="monto"><Monto texto={formatoQ(compras.reduce((s, c) => s + c.subtotal, 0))} /></span>
                </p>
              </section>
            ))}
            <dl className="totales">
              <div className="linea"><dt>Subtotal</dt><dd className="monto"><Monto texto={formatoQ(plan.subtotal)} /></dd></div>
              <div className="linea"><dt>Traslado adicional</dt><dd className="monto"><Monto texto={formatoQ(plan.travel)} /></dd></div>
              <div className="linea total"><dt>Total</dt><dd className="monto"><Monto texto={formatoQ(plan.total)} /></dd></div>
            </dl>
          </div>
        </>
      )}
    </article>
  );
}

export function Resultado({ estado, rows, date, productoInvalido }: { productoInvalido?: string; estado: Estado; rows: Observation[]; date: string }) {
  const [una, cambiarUna] = useState(false);
  const [dos, cambiarDos] = useState<boolean | null>(null);
  let resumen: Resumen;
  switch (estado.tipo) {
    case "vacia":
      resumen = { titulo: "Tu canasta está vacía.", detalle: "Pon al menos un paquete para ver la comparación." };
      break;
    case "invalido": {
      const ambos = estado.cantidad && estado.traslado;
      resumen = {
        insignia: ambos ? "Datos por corregir" : estado.cantidad ? "Cantidad inválida" : "Traslado inválido",
        titulo: ambos ? "Revisa los datos" : estado.traslado ? "Revisa el traslado adicional"
          : productoInvalido ? `Revisa la cantidad de ${productoInvalido}` : "Revisa las cantidades",
        detalle: "Corrige los campos marcados para ver el total y la recomendación.",
      };
      break;
    }
    case "sin-datos":
      resumen = {
        titulo: "Esa combinación no está en la demostración.",
        detalle: "Prueba con otras cantidades o con otro traslado.",
      };
      break;
    case "error":
      resumen = {
        titulo: "No se pudo hacer la comparación.",
        detalle: "Los datos no son válidos. Revisa la canasta y el traslado e inténtalo otra vez.",
      };
      break;
    case "listo":
      resumen = resumir(estado.comparacion, estado.productos.length);
      break;
  }

  const listo = estado.tipo === "listo" ? estado : null;
  const c = listo?.comparacion;
  const faltantes = listo ? faltantesPorTienda(rows, listo.productos, date) : [];
  const error = estado.tipo === "invalido" || estado.tipo === "error";
  const recomienda = c?.best && c.single;
  const tono = error ? "fallo" : recomienda ? "bien" : "neutro";
  const abiertaDos = dos ?? !c?.single;

  return (
    <section className="resultado" aria-label="Comparación">
      <div className={`resumen ${tono}`} role="status" aria-live="polite" aria-atomic="true">
        <span className="insignia">
          <Icono nombre={error ? "error" : recomienda ? "check_circle" : "info"} />
          {recomienda ? `Opción recomendada: ${c.best === "single" ? "Una tienda" : "Dos tiendas"}`
            : resumen.insignia ?? "Comparación"}
        </span>
        <h2 className="resumen-titulo">{conMontos(resumen.titulo)}</h2>
        <p>{conMontos(resumen.detalle)}</p>
      </div>

      {listo && c && c.best !== null && (
        <div className="opciones">
          {c.single && (
            <Opcion plan={c.single} recomendada={c.best === "single"} rows={rows} date={date}
              abierta={una} alternar={() => cambiarUna(!una)} />
          )}
          <Opcion doble plan={c.split} recomendada={!!c.single && c.best === "split"} rows={rows} date={date}
            abierta={abiertaDos} alternar={() => cambiarDos(!abiertaDos)}
            sinPlan={listo.productos.length === 1
              ? "Con un solo producto no hay nada que dividir."
              : "No hay una combinación de dos tiendas que cubra toda la canasta."}
          />
        </div>
      )}

      {faltantes.length > 0 && (
        <section className="faltantes" aria-labelledby="titulo-faltantes">
          <h3 id="titulo-faltantes">Lo que no se pudo usar</h3>
          <p className="ayuda">Solo explica por qué falta algo en cada tienda; no cambia los totales.</p>
          {faltantes.map(t => (
            <div key={t.store}>
              <h4>{etiquetaDesdeId(t.store)}</h4>
              <ul>
                {t.faltantes.map(f => (
                  <li key={f.producto}>
                    <strong>{f.producto}:</strong> {f.motivos.join(" ")}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </section>
  );
}
