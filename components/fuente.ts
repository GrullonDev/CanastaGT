// Única costura con los datos. Aquí viven los fixtures de la rama de interfaz;
// el parche de integración la cambia por lib/engine.ts.
import type { Comparison, Item, Observation } from "../lib/contract.ts";
import { FILAS, buscarCaso } from "./fixtures.ts";

export const filas: Observation[] = FILAS;

// null = esta combinación no tiene fixture.
export function comparar(items: Item[], _rows: Observation[], _date: string, travel: number): Comparison | null {
  const clave = items
    .map(i => `${i.id}:${i.size}:${i.unit}:${i.quantity}`)
    .sort()
    .join("|");
  return buscarCaso(clave, travel);
}
