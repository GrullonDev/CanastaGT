"use client";

import { useMemo, useState } from "react";
import type { Item, Observation } from "../lib/contract.ts";
import { comparar } from "./fuente.ts";
import { etiquetaDesdeId, leerTraslado, presentacion } from "./formato.ts";
import { Resultado } from "./Resultado.tsx";
import type { Estado, Producto } from "./tipos.ts";

const MAX_PAQUETES = 99;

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

function leerPaquetes(texto: string): number {
  return texto === "" ? 0 : Number(texto);
}

export function Comparador({ rows, date }: { rows: Observation[]; date: string }) {
  const productos = useMemo(() => catalogo(rows), [rows]);
  const [paquetes, setPaquetes] = useState<Record<string, string>>(() =>
    Object.fromEntries(productos.map(p => [p.clave, "1"])),
  );
  const [traslado, setTraslado] = useState("20.00");

  const lectura = leerTraslado(traslado);
  const errorTraslado = lectura.ok ? null : lectura.mensaje;

  const estado = useMemo<Estado>(() => {
    const elegidos = productos.filter(p => leerPaquetes(paquetes[p.clave] ?? "0") > 0);
    if (elegidos.length === 0) return { tipo: "vacia" };
    if (!lectura.ok) return { tipo: "traslado-invalido" };
    const items: Item[] = elegidos.map(p => ({
      id: p.id, size: p.size, unit: p.unit,
      quantity: leerPaquetes(paquetes[p.clave]) * p.size,
    }));
    try {
      const comparacion = comparar(items, rows, date, lectura.centavos);
      return comparacion
        ? { tipo: "listo", comparacion, productos: elegidos, centavos: lectura.centavos }
        : { tipo: "sin-datos" };
    } catch (e) {
      if (e instanceof RangeError) return { tipo: "error" };
      throw e;
    }
  }, [productos, paquetes, lectura, rows, date]);

  function cambiar(clave: string, valor: string) {
    const limpio = valor.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 2);
    setPaquetes(prev => ({ ...prev, [clave]: limpio }));
  }

  function sumar(clave: string, delta: number) {
    const actual = leerPaquetes(paquetes[clave] ?? "0");
    const nuevo = Math.min(MAX_PAQUETES, Math.max(0, actual + delta));
    setPaquetes(prev => ({ ...prev, [clave]: String(nuevo) }));
  }

  function normalizar(clave: string) {
    if (paquetes[clave] === "") setPaquetes(prev => ({ ...prev, [clave]: "0" }));
  }

  return (
    <>
      <div className="entradas">
        <fieldset className="panel">
          <legend>Tu canasta</legend>
          <p className="ayuda" id="ayuda-canasta">
            Elige cuántos paquetes de cada producto. Cada paquete trae la cantidad que dice su presentación.
          </p>
          <ul className="productos" aria-describedby="ayuda-canasta">
            {productos.map(p => {
              const n = leerPaquetes(paquetes[p.clave] ?? "0");
              return (
                <li key={p.clave} className="producto">
                  <div className="producto-nombre">
                    <span className="producto-titulo">{p.nombre}</span>
                    <span className="producto-detalle">{presentacion(p.size, p.unit)} por paquete</span>
                  </div>
                  <div className="cantidad">
                    <button
                      type="button" className="boton-cantidad"
                      aria-label={`Quitar un paquete de ${p.etiqueta}`}
                      disabled={n <= 0}
                      onClick={() => sumar(p.clave, -1)}
                    >
                      <span aria-hidden="true">−</span>
                    </button>
                    <input
                      className="campo-cantidad" type="text" inputMode="numeric" autoComplete="off"
                      aria-label={`Paquetes de ${p.etiqueta}`}
                      value={paquetes[p.clave] ?? "0"}
                      onChange={e => cambiar(p.clave, e.target.value)}
                      onBlur={() => normalizar(p.clave)}
                    />
                    <button
                      type="button" className="boton-cantidad"
                      aria-label={`Agregar un paquete de ${p.etiqueta}`}
                      disabled={n >= MAX_PAQUETES}
                      onClick={() => sumar(p.clave, 1)}
                    >
                      <span aria-hidden="true">+</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </fieldset>

        <div className="panel">
          <label className="etiqueta-campo" htmlFor="traslado">Traslado adicional (en quetzales)</label>
          <p className="ayuda" id="ayuda-traslado">
            Lo que costaría ir a una segunda tienda. Escribe 20, 20.00 o 20,00.
          </p>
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
          {errorTraslado && (
            <p className="error-campo" id="error-traslado">
              <strong>Revisa este dato:</strong> {errorTraslado}
            </p>
          )}
        </div>
      </div>

      <Resultado estado={estado} rows={rows} date={date} />
    </>
  );
}
