import { Fragment, type ReactNode } from "react";
import type { Comparison, Observation, Plan, Purchase } from "../lib/contract.ts";
import type { Estado } from "./tipos.ts";
import { etiquetaDesdeId, fechaCorta, fechaLarga, formatoPorcentaje, formatoQ, plural, presentacion } from "./formato.ts";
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

type Resumen = { titulo: string; detalle: string };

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
      titulo: "Conviene dividir la compra en dos tiendas.",
      detalle: `Ninguna tienda tiene toda la canasta, así que no hay una compra en una sola tienda para comparar. El total de dividir es ${formatoQ(c.split.total)}, con traslado incluido. No calculamos ahorro ni porcentaje.`,
    };
  }
  if (c.single && c.split === null) {
    return {
      titulo: "Conviene comprar todo en una tienda.",
      detalle:
        nProductos === 1
          ? "Con un solo producto no hay nada que dividir entre dos tiendas."
          : "No hay una combinación de dos tiendas que cubra toda la canasta.",
    };
  }
  const neto = c.netSavings;
  if (c.best === "split" && neto !== null && neto > 0) {
    const pct = c.savingsPercent !== null ? ` (${formatoPorcentaje(c.savingsPercent)})` : "";
    return {
      titulo: "Conviene dividir la compra en dos tiendas.",
      detalle: `Ahorras ${formatoQ(neto)}${pct} frente a comprar todo en una tienda, ya sumado el traslado adicional.`,
    };
  }
  if (neto === 0) {
    return {
      titulo: "Conviene comprar todo en una tienda.",
      detalle: `Dividir la compra cuesta lo mismo (${formatoQ(c.single?.total ?? 0)}), así que no vale la pena el viaje extra.`,
    };
  }
  if (neto !== null && neto < 0) {
    return {
      titulo: "Conviene comprar todo en una tienda.",
      detalle: `Dividir la compra cuesta ${formatoQ(-neto)} más que comprar todo en una tienda, ya sumado el traslado adicional.`,
    };
  }
  return { titulo: "Esta es la mejor opción para tu canasta.", detalle: "" };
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
  titulo, plan, recomendada, sinPlan, rows, date,
}: {
  titulo: string; plan: Plan | null; recomendada: boolean; sinPlan: string; rows: Observation[]; date: string;
}) {
  return (
    <article className={`opcion${recomendada ? " recomendada" : ""}`}>
      <header className="opcion-cabeza">
        <h3>{titulo}</h3>
        {recomendada && <span className="insignia">Recomendada</span>}
      </header>
      {plan === null ? (
        <p className="sin-plan">{sinPlan}</p>
      ) : (
        <>
          {porTienda(plan.purchases).map(([tienda, compras]) => (
            <section key={tienda} className="tienda" aria-label={etiquetaDesdeId(tienda)}>
              <h4>{etiquetaDesdeId(tienda)}</h4>
              <ul>
                {compras.map(c => (
                  <li key={`${c.id}|${c.size}|${c.unit}`}>
                    <span className="linea">
                      <span>
                        {etiquetaDesdeId(c.id)} {presentacion(c.size, c.unit)} ×{" "}
                        {plural(c.packages, "paquete", "paquetes")}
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
        </>
      )}
    </article>
  );
}

export function Resultado({ estado, rows, date }: { estado: Estado; rows: Observation[]; date: string }) {
  let resumen: Resumen;
  switch (estado.tipo) {
    case "vacia":
      resumen = { titulo: "Tu canasta está vacía.", detalle: "Pon al menos un paquete para ver la comparación." };
      break;
    case "invalido": {
      const que = estado.cantidad && estado.traslado
        ? "las cantidades de paquetes y el traslado adicional"
        : estado.cantidad ? "las cantidades de paquetes" : "el traslado adicional";
      resumen = {
        titulo: "Todavía no se puede comparar.",
        detalle: `Corrige ${que} para ver la comparación. No se muestra ningún total mientras haya datos por corregir.`,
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
  const tono = !listo ? "aviso" : c?.best === null ? "aviso" : "bien";

  return (
    <section className="resultado" aria-labelledby="titulo-resultado">
      <h2 id="titulo-resultado">Comparación</h2>
      <div className={`resumen ${tono}`} role="status" aria-live="polite" aria-atomic="true">
        <p className="resumen-titulo">{resumen.titulo}</p>
        {resumen.detalle && <p>{conMontos(resumen.detalle)}</p>}
      </div>

      {listo && c && c.best !== null && (
        <div className="opciones">
          <Opcion
            titulo="Una tienda" plan={c.single} recomendada={c.best === "single"} rows={rows} date={date}
            sinPlan="Ninguna tienda tiene toda la canasta con precio vigente."
          />
          <Opcion
            titulo="Hasta dos tiendas" plan={c.split} recomendada={c.best === "split"} rows={rows} date={date}
            sinPlan={
              listo.productos.length === 1
                ? "Con un solo producto no hay nada que dividir."
                : "No hay una combinación de dos tiendas que cubra toda la canasta."
            }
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

      <p className="aviso-pie">
        Precios ficticios de demostración, no de mercado. Fecha de comparación: {fechaLarga(date)}.
      </p>
    </section>
  );
}
