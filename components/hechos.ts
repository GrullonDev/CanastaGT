// Hechos de las observaciones, solo descriptivos: no influyen en los totales.
import type { Item, Observation } from "../lib/contract.ts";
import { etiquetaDesdeId, fechaCorta, presentacion } from "./formato.ts";

type Clave = Pick<Item, "id" | "size" | "unit">;

export function tiendasDe(rows: Observation[]): string[] {
  return [...new Set(rows.map(r => r.store))].sort();
}

// Observación más reciente de la tienda para el producto, ya publicada a la fecha.
export function observacionUsada(rows: Observation[], store: string, item: Clave, date: string): Observation | undefined {
  let ultima: Observation | undefined;
  for (const r of rows) {
    if (r.store !== store || r.id !== item.id || r.size !== item.size || r.unit !== item.unit || r.from > date) continue;
    if (!ultima || ultima.from < r.from) ultima = r;
  }
  return ultima;
}

export type Faltante = { producto: string; motivos: string[] };
export type FaltantesTienda = { store: string; faltantes: Faltante[] };

export function faltantesPorTienda(rows: Observation[], items: Clave[], date: string): FaltantesTienda[] {
  return tiendasDe(rows)
    .map(store => {
      const faltantes: Faltante[] = [];
      for (const item of items) {
        const o = observacionUsada(rows, store, item, date);
        const motivos: string[] = [];
        if (!o) {
          motivos.push("Sin precio registrado a la fecha de comparación.");
        } else {
          if (!o.available) motivos.push(`No disponible o sin confirmar (observado el ${fechaCorta(o.from)}).`);
          if (o.condition) motivos.push(`Precio con condición: ${o.condition}. No se usa.`);
          if (o.until < date) motivos.push(`El precio venció el ${fechaCorta(o.until)}.`);
        }
        if (motivos.length > 0) {
          faltantes.push({ producto: `${etiquetaDesdeId(item.id)} · ${presentacion(item.size, item.unit)}`, motivos });
        }
      }
      return { store, faltantes };
    })
    .filter(t => t.faltantes.length > 0);
}
