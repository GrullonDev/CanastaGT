"use client";

import { useMemo, useState } from "react";
import type { Item, Observation } from "../lib/contract.ts";
import { comparar } from "./fuente.ts";
import { MAX_PAQUETES, etiquetaDesdeId, leerPaquetes, leerTraslado, presentacion } from "./formato.ts";
import { Icono } from "./Icono.tsx";
import { Resultado } from "./Resultado.tsx";
import type { Estado, Producto } from "./tipos.ts";

function catalogo(rows: Observation[]): Producto[] {
  const vistos = new Map<string, Producto>();
  for (const r of rows) {
    const clave = `${r.id}|${r.size}|${r.unit}`;
    if (!vistos.has(clave)) {
      const nombre = etiquetaDesdeId(r.id);
      vistos.set(clave, {
        clave, id: r.id, size: r.size, unit: r.unit, nombre,
        etiqueta: `${nombre} ${presentacion(r.size, r.unit)}`,
      });
    }
  }
  return [...vistos.values()].sort(
    (a, b) => a.id.localeCompare(b.id) || a.size - b.size || a.unit.localeCompare(b.unit),
  );
}

export function Comparador({ rows, date }: { rows: Observation[]; date: string }) {
  const productos = useMemo(() => catalogo(rows), [rows]);
  const [paquetes, setPaquetes] = useState<Record<string, string>>(() =>
    Object.fromEntries(productos.map(p => [p.clave, "1"])),
  );
  const [traslado, setTraslado] = useState("20.00");

  const lectura = leerTraslado(traslado);
  const errorTraslado = lectura.ok ? null : lectura.mensaje;

  const lecturas = useMemo(
    () => productos.map(p => ({ p, lectura: leerPaquetes(paquetes[p.clave] ?? "0") })),
    [productos, paquetes],
  );
  const invalidos = lecturas.filter(l => !l.lectura.ok);
  const hayCantidadInvalida = invalidos.length > 0;

  const estado = useMemo<Estado>(() => {
    if (hayCantidadInvalida) return { tipo: "invalido", cantidad: true, traslado: !lectura.ok };
    const elegidos = lecturas.flatMap(({ p, lectura: l }) =>
      l.ok && l.paquetes > 0 ? [{ p, paquetes: l.paquetes }] : [],
    );
    if (elegidos.length === 0) return { tipo: "vacia" };
    if (!lectura.ok) return { tipo: "invalido", cantidad: false, traslado: true };
    const items: Item[] = elegidos.map(({ p, paquetes: n }) => ({
      id: p.id, size: p.size, unit: p.unit, quantity: n * p.size,
    }));
    try {
      const comparacion = comparar(items, rows, date, lectura.centavos);
      return comparacion
        ? { tipo: "listo", comparacion, productos: elegidos.map(e => e.p), centavos: lectura.centavos }
        : { tipo: "sin-datos" };
    } catch (e) {
      if (e instanceof RangeError) return { tipo: "error" };
      throw e;
    }
  }, [lecturas, hayCantidadInvalida, lectura, rows, date]);

  function cambiar(clave: string, valor: string) {
    setPaquetes(prev => ({ ...prev, [clave]: valor }));
  }

  function sumar(clave: string, actual: number, delta: number) {
    const nuevo = Math.min(MAX_PAQUETES, Math.max(0, actual + delta));
    setPaquetes(prev => ({ ...prev, [clave]: String(nuevo) }));
  }

  return (
    <>
      <div className="entradas">
        <fieldset className="panel">
          <legend>Tu canasta</legend>
          <p className="ayuda" id="ayuda-canasta">
            <span className="movil">Cantidad en paquetes por producto.</span>
            <span className="amplio">Ajusta la cantidad de paquetes que necesitas.</span>
          </p>
          <ul className="productos" aria-describedby="ayuda-canasta">
            {lecturas.map(({ p, lectura: l }, i) => {
              const n = l.ok ? l.paquetes : null;
              const idError = `error-cantidad-${i}`;
              return (
                <li key={p.clave} className="producto">
                  <div className="producto-nombre">
                    <span className="producto-titulo">{p.nombre} · {presentacion(p.size, p.unit)}</span>
                    <span className="producto-detalle"><span className="movil">Paquetes</span><span className="amplio">Cantidad en paquetes</span></span>
                  </div>
                  <div className="cantidad">
                    <button
                      type="button" className="boton-cantidad"
                      aria-label={`Quitar un paquete de ${p.etiqueta}`}
                      disabled={n === null || n <= 0}
                      onClick={() => n !== null && sumar(p.clave, n, -1)}
                    >
                      <Icono nombre="remove" />
                    </button>
                    <input
                      className="campo-cantidad" type="text" inputMode="numeric" autoComplete="off"
                      aria-label={`Paquetes de ${p.etiqueta}`}
                      value={paquetes[p.clave] ?? "0"}
                      onChange={e => cambiar(p.clave, e.target.value)}
                      aria-invalid={l.ok ? undefined : true}
                      aria-describedby={l.ok ? undefined : idError}
                    />
                    <button
                      type="button" className="boton-cantidad"
                      aria-label={`Agregar un paquete de ${p.etiqueta}`}
                      disabled={n === null || n >= MAX_PAQUETES}
                      onClick={() => n !== null && sumar(p.clave, n, 1)}
                    >
                      <Icono nombre="add" />
                    </button>
                  </div>
                  {!l.ok && (
                    <p className="error-campo error-producto" id={idError}>
                      <Icono nombre="error" /> {l.mensaje}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </fieldset>

        <div className="panel">
          <label className="etiqueta-campo" htmlFor="traslado"><Icono nombre="directions_bus" />Traslado adicional (GTQ)</label>
          <div className="campo-moneda">
            <span className="prefijo" aria-hidden="true">Q</span>
            <input
              id="traslado" className="campo-texto" type="text" inputMode="decimal" autoComplete="off"
              value={traslado}
              onChange={e => setTraslado(e.target.value)}
              aria-invalid={errorTraslado ? true : undefined}
              aria-describedby={errorTraslado ? "ayuda-traslado error-traslado" : "ayuda-traslado"}
            />
          </div>
          <p className="ayuda" id="ayuda-traslado">Lo que te cuesta ir a una segunda tienda</p>
          {errorTraslado && (
            <p className="error-campo" id="error-traslado">
              <Icono nombre="error" /> {errorTraslado}
            </p>
          )}
        </div>
      </div>

      <Resultado estado={estado} productoInvalido={invalidos.length === 1 ? invalidos[0].p.nombre : undefined} rows={rows} date={date} />
    </>
  );
}
